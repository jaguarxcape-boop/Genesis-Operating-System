<?php

	include_once("../connections/connection.php");	
	
	function genstaffID()
	{
		$rs ="SELECT max(staffno) as staffno from schoolinfo.staff_tb";
		$qu = mysql_query($rs);
		$rw = mysql_fetch_array($qu) or die(mysql_error());
		$regno = substr($rw['staffno'],2,4);
		
		if($regno =='')
		{
			$id = "ST". "0001"; 
		}
		else
		{
			$rgno = $regno+1;
			
			if(strlen($rgno) ==1)
			{
				$id = "ST" . "000".$rgno ;
			}
			else if (strlen($rgno) == 2)
			{
				$id = "ST" . "00".$rgno ;
			}
			else if (strlen($rgno) == 3)
			{
				$id = "ST" . "0".$rgno ;
			}
			else if (strlen($rgno) ==4 )
			{
				$id = "ST" .$rgno ;
			}
		 
		}
		echo $id;	
	}
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Employee</title>



<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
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
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">EMPLOYEE INFORMATION</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please enter  details of staff</td> </tr>
                                                             <tr>
                                                               <td colspan="3">&nbsp;</td> </tr>
            <form name="frm" action="empconfig.php" method="post">
                                                             
      <tr>
       <td class="gred">Staff No.</td> <td><input type="text" name="staffno" size="15" value="<?php genstaffID();  ?>" disabled="disabled" id="disabled" />
       <input type="hidden" name="staffno" size="15" value="<?php genstaffID();  ?>" />
       Role: 
       <select name="role" required = "required">
       	<option value=""> -- Select Role --</option>
        
        <?php $role = mysql_query("SELECT roleid, role from schoolinfo.staff_role");
			while( $qurole = mysql_fetch_array($role))
			{
		  ?>
          <option value="<?php echo $qurole['roleid']; ?>"> <?php echo $qurole['role']; ?> </option>
          <?php
		  }
		  ?>
       </select>
       </td> <td style="color:#0C6;">**Cf</td></tr>
       
        <tr>
       <td class="gred">Title.</td> <td colspan="2">
       <select name="title">
        	<option value="Mr."> Mr. </option>
            <option value="Miss." > Miss. </option>
            <option value="Ms." > Ms</option>
             <option value="Mrs." > Mrs</option>
        </select>
       </td> 
                                                            
        <tr>
           <td class="gred">Surname</td> <td>
           <input type='text' name="surname" size="50" required = "required"/>
           </td> <td style="color:#F00;">&nbsp;</td></tr>
       <tr>
     		<td class="gred">First Name</td> <td colspan="2">
            <input type="text" name="fname" size="50" required = "required"/>
            </td></tr>
    <tr>
      <td class="gred">Other Name(s)</td> <td colspan="2">
      <input type='text' size="50" name="oname" />
      </td></tr>
      
      <tr>
         <td class="gred"> Date of Birth</td> <td colspan="2">
          <input type="text" name="dob" required = "required" id="date" />
         </td></tr>
         
       <tr>
         <td class="gred">Gender</td> <td colspan="2">
         Male <input type='radio' checked="checked" value="M" name="sex"/> Female<input type='radio' value="F" name="sex" />
         </td></tr>
         <tr> 
         	<td class="gred"> 
            Marital Status
            </td>
            <td colspan="2">
            <select name="marital" required = "required">
            	<option value=""> Select Status </option>
                <option value="Single"> Single</option>
                <option value="Married"> Married</option>
                <option value="Divorced ">Divorced  </option>
            </select>
            &nbsp; &nbsp;&nbsp;&nbsp;No. of Children
            
            <select name="children">
            	<option value=""> -- Select --</option>
                <option value="0"> NILL</option>
                <option value="1"> 1</option>
                <option value="2"> 2</option>
                <option value="3"> 3</option>
                <option value="4"> 4</option>
                <option value="5"> 5</option>
                <option value="6"> 6</option>
            </select>
            </td>
         
         </tr>
         <tr>
         	<td class="gred"> 
       		Name of Spouse
            </td>
            <td>
            <input type="text" name="spouse" size="50" />
            </td>
         
         </tr>
         
     <tr>
         <td class="gred"> Date Enroled</td> <td colspan="2">
          <input type="text" name="doa"  id="date1" />
         </td></tr>
         
       <tr><td class="gred">Academic Year</td> <td colspan="2">
      <select name="sess" required = "required">
        <option value=""> --- Select Session ---</option>
       <?php
	  
	   	$gt_ses = mysql_query("SELECT distinct(year) from schoolinfo.academic_year
								ORDER by year desc");
				while($rs_sess = mysql_fetch_array($gt_ses))
				{
	   ?>
       <option value="<?php echo $rs_sess['year']; ?>">  <?php echo $rs_sess['year']; ?></option>
       <?php
				}
	   ?>
       </select>
     &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Term
       <select name="term" required = "required">
        	<option value=""> --- Select Term ---</option>
            <option value="1"> First Term </option>
            <option value="2"> Second Term </option>
            <option value="3"> Third Term </option>
        </select>
       </td></tr>
      
      <tr>
         <td class="gred"> Qualification</td> <td colspan="2">
          <select name="qualifi" required = "required">
          	<option value=""> Select Qualification  </option>
            <option  value="SSCE" > SSCE </option>
             <option  value="WASSCE" > WASSCE </option>
             <option  value="CERTIFICATE A">CERTIFICATE A</option>
              <option  value="DIPLOMA" > DIPLOMA </option>
          </select>
          
         &nbsp; Duration
          <select name="duration" required = "required">
          	<option value=""> -- Duration --</option>
            <option value="1"> One year </option>
            <option value="2"> Two year </option>
            <option value="3"> Three year </option>
            <option value="4"> Four year </option>
          </select>
         </td></tr>
      
         <tr>
        
         <td class="gred">Last School</td> <td colspan="2">
          <textarea rows="3" cols="40" name="fschool">
          
          </textarea>
         </td></tr>
         <tr>
         <td class="gred"> Contact 1</td> <td colspan="2">
          <input type="text" name="mobile" size="20" /> &nbsp; &nbsp;  Contact 2
			<input type="text" name="phone" size="20" />
         </td></tr>
          <tr>
         <td class="gred"> Permanent  Address
         
         </td> <td colspan="2">
          <textarea rows="3" cols="50" name="address">
         </textarea>
         </td></tr>
            <tr>
         <td class="gred"> E-mail</td> <td colspan="2">
          <input type="text" name="email"  size="50"/>
         </td></tr>
        
        
        <tr id='bgg'><td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> <td></td></tr>
                                                          
           
           </form>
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