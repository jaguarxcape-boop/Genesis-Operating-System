<?php

	include_once("../connections/connection.php");	
	
	$staffno = $_GET['staff'];
	
	$query = mysql_query("SELECT * from schoolinfo.staff_tb
						WHERE staffno= '$staffno'");
	$row = mysql_fetch_array($query);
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
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">&nbsp;</td> 
                                                      </tr>
                                                             <tr>
                                                               <td colspan="3">&nbsp;</td> </tr>
            <form name="frm" action="employee.php" method="post">
                                                             
      <tr>
       <td class="gred">Staff No.</td> <td><input type="text" name="staffno" size="15"  value="<?php  echo $row['staffno'] ?>" disabled="disabled" id="disabled" />
      
       </td> <td rowspan="4" style="color:#0C6;" align="right"><img src="viewpics.php?id=<?php echo $row['staffid'];?>" alt="Staff picture" 
                height="150" width="140" id="pics"/></td></tr>
       
        <tr>
       <td class="gred">Title.</td> <td >
         <input type="text" disabled="disabled" id="disabled" value="<?php  echo $row['title'] ?>" />
       </td>         
        <tr>
           <td class="gred">Surname</td> <td>
             <input type='text' name="surname" size="35" disabled="disabled" id="disabled"  value="<?php  echo $row['lname'] ?>"/>
           </td> </tr>
       <tr>
     		<td class="gred">First Name</td> <td >
     		  <input type="text" name="fname" size="35" disabled="disabled" id="disabled"  value="<?php  echo $row['fname'] ?>"/>
   		  </td> </tr>
    <tr>
      <td class="gred">Other Name(s)</td> <td colspan="2">
      <input type='text' size="35" name="oname"  id="disabled" disabled="disabled"  value="<?php  echo $row['mname'] ?>"/>
      </td></tr>
      
      <tr>
         <td class="gred"> Date of Birth</td> <td colspan="2">
          <input type="text" name="dob"  disabled="disabled" id="disabled"   value="<?php  echo $row['dob'] ?>"/>
         </td></tr>
         
       <tr>
         <td class="gred">Gender</td> <td colspan="2">
         Male <input type="text" disabled="disabled" size="10" id="disabled"  value="<?php  echo $row['sex'] ?>" />
         </td></tr>
         <tr> 
         	<td class="gred"> 
            Marital Status
            </td>
            <td colspan="2">
            <input type="text" disabled="disabled" id="disabled"  value="<?php  echo $row['marital_status'] ?>"/>
            &nbsp; &nbsp;&nbsp;&nbsp;No. of Children
            
            <input type="text" id="disabled" disabled="disabled"  value="<?php  echo $row['children'] ?>"/>
            </td>
         
         </tr>
         <tr>
         	<td class="gred"> 
       		Name of Spouse
            </td>
            <td>
            <input type="text" name="spouse" size="50" id="disabled"  disabled="disabled"  value="<?php  echo $row['spouse'] ?>"/>
            </td>
         
         </tr>
         
     <tr>
         <td class="gred"> Date Enroled</td> <td colspan="2">
          <input type="text" name="doa"  disabled="disabled" id="disabled"  value="<?php  echo $row['doa'] ?>"/>
         </td></tr>
         
       <tr><td class="gred">Academic Year</td> <td colspan="2">
      <input type="text" id="disabled" disabled="disabled"  size="10"  value="<?php  echo $row['year'] ?>"/>
     &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Term
       <input type="text" id="disabled" disabled="disabled"  value="<?php  echo $row['term'] ?>"/>
       </td></tr>
      
      <tr>
         <td class="gred"> Qualification</td> <td colspan="2">
          <input type="text" id="disabled" disabled="disabled"  value="<?php  echo $row['qualification'] ?>"/>
          
         &nbsp; Duration
          <input type="text" id="disabled" disabled="disabled"  value="<?php  echo $row['duration'] ?>"/>
         </td></tr>
      
         <tr>
        
         <td class="gred">Last School</td> <td colspan="2">
          <textarea rows="3" cols="40" name="fschool">
           <?php  echo $row['last_school'] ?>
          </textarea>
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