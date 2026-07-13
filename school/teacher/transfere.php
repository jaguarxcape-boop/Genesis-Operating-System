<?php
	include_once("../connections/connection.php");	
	
	$studid = $_GET['regno'];
	
	
	$result = "SELECT staffid,staffno, title, lname, mname, fname, doa, dob, t1.sex,
				address, phone, mobile, last_school, 
				email, t1.qualification
				from schoolinfo.staff_tb as t1
				where t1.staffid ='$studid'";
		$query = mysql_query($result);
		$row = mysql_fetch_array($query);
		
	
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - transfere</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js" > </script>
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
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">STAFF TRANSFERE</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please enter the admission details of student</td> </tr>
                                                            
      <form name="frm2" action="transfereconf.php" method="post">                                                     
      <tr>
       <td class="gred">Staff NO.</td> <td>
       <input type="text" name="regno" size="20" value="<?php echo $row['staffno']; ?>" disabled="disabled" id="disabled"/>
       <input type="hidden" name="studid" value="<?php echo $row['staffid'];?>" />
       
       
       </td> <td rowspan="4" style="color:#0C6;" align="right"><img src="../admin/viewpics.php?id=<?php echo $row['staffid'];?>" alt="staff picture" 
                height="150" width="150" id="pics"/></td></tr>
          
        <tr>
      <td class="gred"> Title</td>
      	<td>
        <input type="text" name="title" size="7" value="<?php echo $row['title']; ?>" disabled="disabled" id="disabled"/>
        </td>
      </tr>                                                   
        <tr>
           <td class="gred">Surname</td> <td>
             <input type='text' name="surname" size="50" value="<?php  echo $row['lname'];?>" disabled="disabled" id="disabled"/>
           </td> </tr>
       <tr>
     		<td class="gred">First Name</td> <td >
            <input type="text" name="fname" size="50" value="<?php  echo $row['fname'];?>" disabled="disabled" id="disabled"/>
            </td></tr>
    <tr>
      <td class="gred">Other Name(s)</td> <td colspan="2">
      <input type='text' size="50" name="oname" value="<?php  echo $row['mname'];?>" disabled="disabled" id="disabled"/>
      </td></tr>
       
       <tr>
         <td class="gred">Date of Birth</td> <td colspan="2">
          <input type="text" name="dob" value="<?php echo $row['dob']; ?>" disabled="disabled" id="disabled"/>
         </td></tr>
       <tr>
         <td class="gred">Gender</td> <td colspan="2">
         <input type="text" size="10" value="<?php echo $row['sex'];?>" disabled="disabled" id="disabled"/>
         </td></tr>
         
     <tr>
         <td class="gred">Admission Date</td> <td colspan="2">
          <input type="text" name="doa"  value="<?php echo $row['doa'];?>" disabled="disabled" id="disabled"/>
         </td></tr>
         
       
      
         
       
     
      <tr> 
      	<td class="gred"> Tramsfere</td>
        <td colspan="2">
        <select  name="trans">
        	<option value=""> -- Select --</option>
            <option value="1"> Transfere </option>
            <option value="o"> Still in School </option>
        
        </select>
        &nbsp;&nbsp;&nbsp; &nbsp;
        Date
        <input type="text" name="tdate" id="date" required= "required" />
        </td>
      </tr>
        <tr id='bgg'><td></td> <td></td> <td>
        <input type="submit" class="ui-corner-all" id='send' name="send"  value='send'/>
        </td></tr>
                                                          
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