<?php
include_once("../connections/connection.php");	
		
		// get contract id
		$con_id = $_GET['projectid'];
		
		
		if(isset($_POST['send']))
		{
			$paid_date = $_POST['p_date'];
			$amount = $_POST['paid_amount'];
			$proj_id = $_POST['projectid'];
			$remarks = $_POST['remarks'];
			$paid_date1 =  getDate1($paid_date);
			 
			$qu_duplcate = mysql_query("SELECT * from schoolinfo.project_insatllment 
							WHERE projectid = '$proj_id' and p_date = '$paid_date1' and amount = '$amount'") or die(mysql_error());
			// prevent duplication
			if (mysql_num_rows ($qu_duplcate) == 1)
			{
				echo "<div align=center style='color:red' > ";
				echo "This amount has already been entered into the database!!!!!!!!!!!";
				echo "</div>";
			}
			else
			{
				// insert into database
				$insert_query = mysql_query("insert into schoolinfo.project_insatllment
											(projectid, p_date, amount, remarks)
											values('$proj_id','$paid_date1','$amount','$remarks')") or die(mysql_error());
				// update amount left in project table
				$update_query = mysql_query("UPDATE schoolinfo.project
											set amount_left = amount_left - '$amount'
											WHERE projectid = '$proj_id'") or die(mysql_error());
											
			}
			
			
		}
		
		// get construction details
		$get_query = mysql_query("SELECT * from schoolinfo.project
									WHERE projectid = '$con_id'") or die(mysql_error());
		$rw_query = mysql_fetch_array($get_query);
		
		// fetch data from project instalment tablle
	$fetch_data_query = mysql_query("SELECT t1.projectid, p_date, t1.amount, t2.proj_name from schoolinfo.project_insatllment as t1
									left JOIN schoolinfo.project as t2 on t2.projectid = t1.projectid
									WHERE t1.projectid = '$con_id' ") or die(mysql_error());
		
		
		///date function
		 function getDate1($date1)
		{
			$day = substr($date1,3,2);
			$mon = substr($date1,0,2);
			$year = substr($date1,6,4);
			
			$date = $year. '-'.$mon. '-'.$day;
			return $date;	
		}

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Admission</title>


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
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">INSTALLATION PAYMENT TO CONTRACTORS</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">
                                                                 
                                                              </td> </tr>
                                                            
           <form name="frm" action="" method="post">                                                 
      <tr>
       <td width="24%" class="gred">Project Name</td> <td colspan="2">
      <input type='text' name="pname" size="70"  value = "<?php echo $rw_query['proj_name']; ?>"  disabled="disabled" id="disabled"/>       <input type="hidden" name="projectid" value="<?php echo $rw_query['projectid']; ?>" />
         </td> </tr> 
                                                         
        <tr>
          <td class="gred">Company</td> <td colspan="2">
            <input type='text' name="company" size="70" value="<?php  echo $rw_query['comp_name']; ?>"  disabled="disabled" id="disabled"/>
          </td> </tr>
         
     <tr>
       <td class="gred">Contractor's Name</td> 
       <td colspan="2">
       <input type='text' name="contract" size="70"  value = "<?php echo $rw_query['person_award']; ?>"  disabled="disabled" id="disabled"/></td></tr>
           <tr>
           <td class="gred">Agrred Amount</td> 
       <td colspan="2">
       <input type='text' name="a_amount" size="70"  value = "<?php echo $rw_query['amount_involved']; ?>"  disabled="disabled" id="disabled"/>
       </td>
       </tr>
       <tr>
           <td class="gred"> Amount Left</td> 
       <td colspan="2">
       <input type='text' name="l_amount" size="70"  value = "<?php echo $rw_query['amount_left']; ?>"  disabled="disabled" id="disabled"/>
        </td>
       </tr>
       <tr>
           <td class="gred"> Date</td> 
       <td colspan="2"><input type="text" name="p_date" id="date" required = "required"/></td>
       </tr>
       <tr>
           <td class="gred"> Amount Paid</td> 
       <td colspan="2"><input type="text" name="paid_amount" required = "required"/></td>
       </tr>
       
        <tr>
           <td class="gred"> Remarks </td> 
       <td colspan="2"><input type="text" name="remarks" size="50"></td>
       </tr>
                                                            <tr id='bgg'><td></td> <td width="54%">
                                                            
                                                            <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/>
                                                            </td> <td width="22%"></td></tr>
       </form>        
       
       <tr> <td colspan="3"> 
       	<p> </p>
       </td></tr>
       
       
       <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px"> 
       	<td>No.</td>
        <td>Paid Date</td>
        <td>Amount (GH¢)</td>
       </tr>
       <?php
	   $num = 1;
	   	while($rw_fetch = mysql_fetch_array($fetch_data_query))
		{
	   
	   if($num%2 ==1)
					  {
		?>
	
                    <tr style="background-color:#DDD">
     		  <td ><?php echo $num; ?></td>
               <td ><?php 
			  			$yr = substr( $rw_fetch['p_date'],0,4);
						$mt = substr( $rw_fetch['p_date'],5,2);
						$dy = substr( $rw_fetch['p_date'],8,2);
						
						switch($mt)
						{
							case 1:
							$month = "JAN";
							break;
							case 2:
							$month = "FEB";
							break;
							case 3:
							$month = "MAR";
							break;
							case 4:
							$month = "APR";
							break;
							case 5:
							$month = "MAY";
							break;
							case 6:
							$month = "JUNE";
							break;
							case 7:
							$month = "JULY";
							break;
							case 8:
							$month = "AUG";
							break;
							case 9:
							$month = "SEP";
							break;
							case 10:
							$month = "OCT";
							break;
							case 11:
							$month = "NOV";
							break;
							case 12:
							$month = "DEC";
							break;
							default:
							$month = "";
							break;
							
						}
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
						
												 		  
			  ?></td>
                <td ><?php echo $rw_fetch['amount']; ?></td></tr>
       <?php
					  }
		if($num%2 == 0)
					  {
				  ?>
					  <tr style="background-color:#AAA">
                        <td ><?php echo $num; ?></td>
               <td ><?php 
			  			$yr = substr( $rw_fetch['p_date'],0,4);
						$mt = substr( $rw_fetch['p_date'],5,2);
						$dy = substr( $rw_fetch['p_date'],8,2);
						
						switch($mt)
						{
							case 1:
							$month = "JAN";
							break;
							case 2:
							$month = "FEB";
							break;
							case 3:
							$month = "MAR";
							break;
							case 4:
							$month = "APR";
							break;
							case 5:
							$month = "MAY";
							break;
							case 6:
							$month = "JUNE";
							break;
							case 7:
							$month = "JULY";
							break;
							case 8:
							$month = "AUG";
							break;
							case 9:
							$month = "SEP";
							break;
							case 10:
							$month = "OCT";
							break;
							case 11:
							$month = "NOV";
							break;
							case 12:
							$month = "DEC";
							break;
							default:
							$month = "";
							break;
							
						}
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
						
												 		  
			  ?></td>
                <td ><?php echo $rw_fetch['amount']; ?></td></tr>
       <?php
					  }
			$num++;
		}
		?>
     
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