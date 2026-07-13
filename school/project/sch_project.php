<?php
	include_once("../connections/connection.php");	
	//get variables

		

	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Student Details</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<!--<link rel="stylesheet" type="text/css" href="../style/login_style.css" />-->
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />

<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js"> </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>





</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
                                        		
                                                
                                              
                                                
                                                
                                            
                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">PROJECT COMMISSIONING DETAILS</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please enter bid details of project</td> </tr>
                                                            
      <form name="frm2" action="" method="post">                                                     
                                                    
        <tr>
           <td class="gred">Project Name</td> <td>
           <input type='text' name="proj_name" size="50" required= "required"/>
           </td> <td style="color:#F00;">&nbsp;</td></tr>
       <tr>
     		<td class="gred">Name of Company</td> <td colspan="2">
            <textarea name="company" cols="50"  rows = "2" required= "required"> </textarea>
            </td></tr>
            
     <tr>
     		<td class="gred">Name of Person Contracted</td> <td colspan="2">
            <input type="text" name="name_cont" size="50" required= "required"/>
            </td></tr>
    <tr>
      <td class="gred">Academic Year</td> <td colspan="2">
      <select name="year" >
      		<option value=""> -- Year --</option>
            
            <?php
			$qu_yr = mysql_query("SELECT distinct(year) as yr from schoolinfo.academic_year
									order by yr desc limit 3");
			
			while($rw_yr = mysql_fetch_assoc($qu_yr))
			{
			?>
            <option value="<?php echo $rw_yr['yr']; ?>" > <?php echo $rw_yr['yr']; ?> </option>
            <?php
			}
			?>
            
      </select>
      </td></tr>        
     
    <tr>
      <td class="gred">Agrred Amount</td> <td colspan="2">
      <input type='text'  name="amount" />
      </td></tr>
       
       <tr>
         <td class="gred">Commenced Date</td> <td colspan="2">
          <input type="text" name="com_date" id="date" /> </td></tr>
     
         
     <tr>
         <td class="gred">End Date</td> <td colspan="2">
          <input type="text" name="end_date" id="date1" />
         </td></tr>
         
       <tr>
      <td class="gred">Initial Amount to be Paid</td> <td colspan="2">
      <input type='text'  name="ini_amount" />
      </td></tr>
      <tr>
         <td style="color:#09C; font-weight:bold;" colspan="3" align="center"> 
         Additional Information 
         <hr style="color:#2A1FFF" />
         </td>
         </tr>
        <tr>
     		<td class="gred">Contact Adress</td> <td colspan="2">
            <textarea name="address" cols="50" rows="3" > </textarea>
            </td></tr>
            <tr>
     		<td class="gred">Contact No.1</td> <td colspan="2">
            <input type="text" name="mobile"  /> &nbsp; &nbsp;&nbsp; &nbsp;  Contact No.2  <input type="text" name="phone" />
            </td></tr>
     
        <tr id='bgg'><td></td> <td></td> <td>
        <input type="submit" class="ui-corner-all" id='send' name="send"  value='send'/>
        </td></tr>
                                                          
                 </form>
                 
                 
        <tr id='bgg'><td></td> <td colspan="2">
          <?php
		  if(isset($_POST['send']))
		  {
		  //get form variables
		  $proj_name = $_POST['proj_name'];
		  $cont_name =$_POST['name_cont'];
		  $company = $_POST['company'];
		  $amount_aggred = $_POST['amount'];
		  $comm_date =$_POST['com_date'];
		  $end_date =$_POST['end_date'];
		  $ini_pay = $_POST['ini_amount'];
		  $year = $_POST['year'];
		  $address = $_POST['address'];
		  $mobile = $_POST['mobile'];
		  $phone = $_POST['phone'];
		  
		 $comm_date1 =  getDate1($comm_date);
		 $end_date1 = getDate1($end_date);
		  //query to check duplication
		  $ch_query = mysql_query("SELECT * from schoolinfo.project
								WHERE proj_name = '$proj_name' and person_award = '$cont_name' and year = '$year'");
			if(mysql_num_rows($ch_query) == 1)
			{
				echo "<div align=center style='color:red' > ";
				echo "This Contract details has already been entered into the database..........";
				echo "</div>";
			}
			else
			{
				$querty_insert = mysql_query("insert into schoolinfo.project
									(proj_name, comp_name, person_award, amount_involved, commence_date, end_date, 
									initial_payment, year, address, mobile,phone, amount_left)
									values('$proj_name','$company','$cont_name','$amount_aggred','$comm_date1','$end_date1',
									'$ini_pay','$year','$address','$mobile','$phone','$amount_aggred')") or die(mysql_error());
					echo "Data inserted successfully.";
			}
		  }
		 
		  function getDate1($date1)
		{
			$day = substr($date1,3,2);
			$mon = substr($date1,0,2);
			$year = substr($date1,6,4);
			
			$date = $year. '-'.$mon. '-'.$day;
			return $date;	
		}
		  ?>
          
          
        </td> </tr>
                                                    </table>
                                                
                                                
                                                
                                              
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
</td>
                                                
                                                
              
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                   
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>